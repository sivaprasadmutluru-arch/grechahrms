import React from 'react'
import {createRoot} from 'react-dom/client'
import {useForm} from 'react-hook-form'
import PositionAssignments, {PositionBadges} from '../../src/features/employees/PositionAssignments'
import '../../src/index.css'
const options=[{value:1,label:'CEO'},{value:2,label:'Director'},{value:3,label:'HR Manager'},{value:4,label:'Sr. Partner'},{value:5,label:'Developer'}]
function Fixture(){
 const {control,register,handleSubmit,reset}=useForm({defaultValues:{companyId:new URLSearchParams(location.search).has('scoped')?7:undefined,jobPositionId:1,additionalPositionIds:[2,3,4]}})
 return <div className="mx-auto max-w-lg p-4"><h1 className="mb-4 text-lg font-semibold">Poonam — Positions</h1><form onSubmit={handleSubmit(data=>{window.savedPositions=data})}>
  <PositionAssignments control={control} register={register} options={options}/>
  <button className="my-4 rounded-lg bg-blue-600 p-2 text-white" type="submit">Save employee</button>
  <button type="button" onClick={()=>reset({jobPositionId:1,additionalPositionIds:[2,3,4]})}>Reload saved positions</button>
 </form><PositionBadges employee={{positions:[{id:1,name:'CEO',primary:true},{id:2,name:'Director',primary:false}]}}/></div>
}
createRoot(document.getElementById('root')).render(<Fixture/> )
